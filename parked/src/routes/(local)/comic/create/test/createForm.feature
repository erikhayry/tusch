Feature: The create comic form

  @REQ-296-1
  Scenario: The create page links back to my comics
    When I open the "Create New Comic" page on a phone, then on a wide screen
    Then a "Back to comics" link sits above the heading
    And it opens my library

  @REQ-296-2
  Scenario: The form ends with a key note, Settings, Cancel and "Create comic"
    When I open the "Create New Comic" page
    Then the form ends with "Needs an OpenAI key" and a "Settings" link that opens Settings
    And a "Cancel" link that opens my library and makes no comic
    And a "Create comic" button
    And on a 390 px wide phone "Create comic" is in view without scrolling

  @REQ-296-3
  Scenario: The URL and story fields explain themselves
    When I open the "Create New Comic" page
    Then "Source URL (optional)" is described by "An article, story or wiki page to adapt."
    And "Your story (optional)" is described by "20–10,000 characters."

  @REQ-307-1
  Scenario: The story field counts what I type
    When I open the "Create New Comic" page
    Then the story field shows "0 of 10,000" beside its label
    When I type and paste a story
    Then the count follows it, as part of the field's description and not announced on each change
    And in Swedish it reads like "0 av 10 000"
    And above 10,000 the count turns red and "Create comic" is still rejected

  @REQ-289-1
  Scenario: A new comic has the number of panels I chose
    When I open the "Create New Comic" page
    Then "Number of panels (optional)" sits between the story and the comic style, empty, with the hint "1–100. Leave empty to let the AI decide."
    When I make a comic with 100 panels from the article "https://example.com/article"
    Then its comic page lists 100 panels

  @REQ-289-2
  Scenario Outline: A panel count outside 1 to 100 is rejected
    When I try to make a comic with "<count>" panels from the article "https://example.com/article"
    Then I see "Number of panels must be a whole number from 1 to 100." and no comic is made
    When I set it to 3 and try again
    Then the message is gone

    Examples:
      | count |
      | 0     |
      | 101   |
      | 2.5   |

  @REQ-506-1
  Scenario: The AI picks the number of panels when I leave it empty
    When I make a comic from the article "https://example.com/article" and leave "Number of panels (optional)" empty
    Then the comic is made, and its comic page lists the panels the AI chose, from 1 to 30

  @REQ-007
  Scenario Outline: Invalid input is rejected with a message
    When I try to make a comic with <input>
    Then I see an error, never raw JSON or "Internal Error", I stay on the form and no comic is made
    When I fix it and try again
    Then the error is gone

    Examples:
      | input                                 |
      | neither a URL nor a story             |
      | the URL "INVALID_URL"                 |
      | a story shorter than 20 characters    |
      | a story longer than 10,000 characters |

  @REQ-201-1
  Scenario Outline: An invalid field is marked and explained next to it
    When I submit <field> on <page>
    Then that field is marked invalid and its description says why, in my words, not the schema library's

    Examples:
      | field                              | page                        |
      | a story shorter than 20 characters | the "Create New Comic" page |
      | an empty API key                   | Settings                    |

  @REQ-201-2
  Scenario Outline: The invalid-input message is in my language
    Given I chose Swedish
    When I submit <field> on <page>
    Then neither the field nor the error says "Submitted values are invalid"

    Examples:
      | field                              | page                        |
      | a story shorter than 20 characters | the "Create New Comic" page |
      | an empty API key                   | Settings                    |

  @REQ-201-3
  Scenario Outline: A corrected field is no longer marked invalid
    Given I submitted <field> on <page>
    When I correct it and submit again
    Then the field is no longer marked invalid and its message is gone

    Examples:
      | field                              | page                        |
      | a story shorter than 20 characters | the "Create New Comic" page |
      | an empty API key                   | Settings                    |

Feature: The create comic form

  @REQ-296-2
  Scenario: The composer ends with "Create comic"
    When I open the "Create New Comic" page
    Then the form ends with a "Create comic" button
    And on a 390 px wide phone "Create comic" is in view without scrolling

  @REQ-296-3
  Scenario: The source field explains itself
    When I open the "Create New Comic" page
    Then the "Source" field is described by "A link to an article, your own story, or both. A story is 20–10,000 characters."

  @REQ-307-1
  Scenario: The source field counts a long story
    When I open the "Create New Comic" page
    Then the source field shows no character count
    When I paste a story of 9,990 characters
    Then the field shows "9,990 of 10,000", as part of its description and not announced on each change
    And in Swedish it reads "9 990 av 10 000"
    And above 10,000 the count turns red and "Create comic" is still rejected

  @REQ-289-1
  Scenario: A new comic has the number of panels I chose
    When I open the "Create New Comic" page
    Then "More options" is closed
    When I open "More options"
    Then "Number of panels" is empty, described by "Let the AI decide (up to 30)"
    When I make a comic with 100 panels from the article "https://example.com/article"
    Then its workspace lists 100 panels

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
    When I make a comic from the article "https://example.com/article" and leave the number of panels empty
    Then the comic is made, and its workspace lists the panels the AI chose, from 1 to 30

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

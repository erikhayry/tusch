Feature: Errors in the activity card

  @REQ-447-1
  Scenario Outline: A failed generation shows the error in the activity card
    Given I made a comic from the article "https://example.com/article"
    When I <start> and it fails
    Then the <where> says "<title>" and shows the error
    And it has "Try again" and "Close", and no timer or "Cancel generation"

    Examples:
      | start                                 | where         | title                       |
      | create another comic                  | activity card | Couldn't create the comic   |
      | save the key "sk-new-key" on Settings | activity card | Couldn't check the API key  |
      | generate a new image for panel 1      | status bar    | Couldn't generate the image |

  @REQ-447-2
  Scenario Outline: Try again sends the same request again
    Given I made a comic from the article "https://example.com/article"
    When I <start> and it fails the first time
    And I choose "Try again"
    Then the activity card shows the timer from "0:00" and "Cancel generation" again
    And the same <input> is sent again, and when it finishes <result>

    Examples:
      | start                                                                  | input | result                                         |
      | create a comic from the story "A cat on the moon who wants to go home" | story | the new comic opens                            |
      | save the key "sk-new-key" on Settings                                  | key   | I see "Key saved. You can now create a comic." |
      | generate a new image for panel 1                                       | panel | panel 1 shows the new image                    |
      | attach a PNG photo and generate a new image for panel 1 with the instructions "Make it blue" | instructions and photo | panel 1 shows the new image |

  @REQ-447-3
  Scenario: Close keeps what I typed and leaves no error on the page
    When I create a comic from the article "https://example.com/article" and it fails
    And I choose "Close" in the activity card
    Then the card closes and focus is on "Create comic"
    And the composer still holds "https://example.com/article"
    And the page shows no error

  @REQ-449-1
  Scenario Outline: Adding a panel, fixing a crop or saving a key shows the activity card
    Given I made a comic from the article "https://example.com/article"
    When I <start> while the AI is still working
    Then an activity card says "<title>", has a timer counting up from 0:00, the note "Usually takes less than a minute. <stay>" and a "Cancel generation" button, and no other loader shows

    Examples:
      | start                                 | title            | stay               |
      | save the key "sk-new-key" on Settings | Checking API key | Stay on this page. |

  @REQ-449-2
  Scenario Outline: Cancel generation aborts the request and changes nothing
    Given I made a comic from the article "https://example.com/article"
    When I <start> while the AI is still working
    And I press "Cancel generation" in the activity card
    Then the card closes, the browser aborted the request and <unchanged>, with no error on the page

    Examples:
      | start                                 | unchanged       |
      | save the key "sk-new-key" on Settings | no key is saved |

  @REQ-449-4
  Scenario Outline: Close after a failed crop fix or key check gives focus back
    Given I made a comic from the article "https://example.com/article"
    When I <start> and it fails
    And I choose "Close" in the activity card
    Then the card closes, focus is back on "<button>" and <kept>
    And the page shows no error

    Examples:
      | start                                 | button   | kept                                   |
      | save the key "sk-new-key" on Settings | Save key | the key field still holds "sk-new-key" |

Feature: Global instructions on Settings

  @REQ-489-1
  Scenario: Save instructions waits until the page has loaded
    When I open Settings and its scripts haven't loaded yet
    Then "Save instructions" can't be pressed yet
    When the scripts load
    Then "Save instructions" can be pressed

  @REQ-050
  Scenario Outline: Global instructions are saved in the browser
    Given I saved the global instructions "<earlier>"
    When I save the global instructions "<text>" and reload Settings
    Then the field "Added to every AI prompt" shows "<text>", kept only in my browser

    Examples:
      | earlier               | text                                  |
      |                       | Keep dialogue short, write in Swedish |
      | Keep it short         |                                       |

  @REQ-051
  Scenario Outline: Global instructions are added to every AI generation
    Given I made a comic from the article "https://example.com/article"
    And I saved the global instructions "<instructions>"
    When I <generation>
    Then <result>

    Examples:
      | instructions          | generation                         | result                                                                                 |
      | mock-error:rate-limit | make another comic from an article | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | mock-error:rate-limit | remove its cover and add a new one | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | mock-error:rate-limit | add an image to its panel 1        | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | mock-error:rate-limit | add a panel before its panel 1     | the AI says "AI provider rate limit reached, try again shortly" and nothing is added |
      | Keep it short         | make another comic from an article | the comic is made as usual                                                             |
      |                       | make another comic from an article | the comic is made as usual                                                             |

  @REQ-052
  Scenario: Too-long global instructions are rejected
    Given I saved the global instructions "A"
    When I try to save 1001 characters of global instructions
    Then I see "Global instructions can be at most 1000 characters" and after a reload the field still shows "A"

  @REQ-300-2
  Scenario: Global instructions show a live character counter
    Given I saved the global instructions "twelve chars"
    When I go to Settings
    Then the counter under the field reads "12 of 1000", describes the field and is no live region
    When I type 15 characters into the field
    Then the counter reads "15 of 1000"
    When I type 1001 characters into the field
    Then the counter reads "1001 of 1000" in the danger colour
    And pressing "Save instructions" shows "Global instructions can be at most 1000 characters"

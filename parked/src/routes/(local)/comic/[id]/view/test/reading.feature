Feature: Reading a comic

  @REQ-418-1
  Scenario Outline: The speaker's name and the line are separate words in <where>
    Given I made a comic from the article "https://example.com/article"
    When I open it in <where>
    Then each speech bubble shows the speaker's name, a space and then the line
    And the name and the line don't touch

    Examples:
      | where                         |
      | the printed viewer            |
      | the printed downloaded file   |
      | the downloaded file on screen |

  @REQ-474-1
  Scenario: Back to editing comes first among the end links
    Given I made a comic from the article "https://example.com/article"
    When I read it to the end
    Then the end links are "Back to editing", "Download comic" and "All comics", in that order on screen and by Tab

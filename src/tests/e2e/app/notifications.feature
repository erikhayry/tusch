Feature: Notifications when AI work is done

  @REQ-92-1
  Scenario Outline: An AI action offers an opt-in "Notify me when it's done" switch
    Given my browser can show notifications and hasn't been asked yet
    When I start <action>, and it is still running
    Then the activity card offers "Notify me when it's done", and nothing has asked for permission yet
    When I turn it on
    Then the browser asks once, and the switch stays on and can't be turned off

    Examples:
      | action         |
      | making a comic |

  @REQ-92-2
  Scenario Outline: A finished AI action in a hidden tab shows one notification
    Given my browser allows notifications
    When <action>
    Then <result>

    Examples:
      | action                         | result                                               |
      | I make a comic in a hidden tab | one notification "Comic ready" shows, naming the comic |
